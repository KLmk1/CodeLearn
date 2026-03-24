#include <stdio.h>
#include <stdlib.h>

int main()
{
    int a,b;
    scanf("%d",&a);
    scanf("%d",&b);
    if ((a%2==1) && (b%2==1))
    printf("True");
    else   printf("False");
    return 0;
}
